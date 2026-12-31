'use client';

import { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  exportProductsToCsv,
  formatMoney,
  formatRelativeDate,
  getPrimaryImage,
  triggerFileDownload,
} from '../lib/catalogRepository';
import { Category, Collection, Product, ProductStatus, StoreSettings } from '../types/catalog';
import { EmptyState, MediaThumbnail, ProductStatusText, StockStatusText } from './ui/Primitives';

export interface ProductFilterPreset {
  categoryId?: string;
  collectionId?: string;
  status?: 'all' | ProductStatus;
}

interface ProductsViewProps {
  products: Product[];
  categories: Category[];
  collections: Collection[];
  settings: StoreSettings;
  filterPreset: ProductFilterPreset | null;
  onClearPreset: () => void;
  onAddProduct: () => void;
  onEditProduct: (id: string) => void;
  onDuplicateProduct: (id: string) => void;
  onDeleteProduct: (id: string) => void;
  onBulkStatus: (ids: string[], status: ProductStatus) => void;
  onBulkCategory: (ids: string[], categoryId: string | null) => void;
  onBulkDelete: (ids: string[]) => void;
  onOpenImport: () => void;
}

type SortKey = 'updated' | 'title' | 'price-asc' | 'price-desc' | 'stock-asc';

export function ProductsView({
  products,
  categories,
  collections,
  settings,
  filterPreset,
  onClearPreset,
  onAddProduct,
  onEditProduct,
  onDuplicateProduct,
  onDeleteProduct,
  onBulkStatus,
  onBulkCategory,
  onBulkDelete,
  onOpenImport,
}: ProductsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>(
    filterPreset?.status ?? 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>(filterPreset?.categoryId ?? 'all');
  const [collectionFilter, setCollectionFilter] = useState<string>(
    filterPreset?.collectionId ?? 'all'
  );
  const [sortBy, setSortBy] = useState<SortKey>('updated');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const effectiveStatus = filterPreset?.status ?? statusFilter;
  const effectiveCategory = filterPreset?.categoryId ?? categoryFilter;
  const effectiveCollection = filterPreset?.collectionId ?? collectionFilter;

  const setStatus = (val: 'all' | ProductStatus) => {
    onClearPreset();
    setStatusFilter(val);
  };
  const setCategory = (val: string) => {
    onClearPreset();
    setCategoryFilter(val);
  };
  const setCollection = (val: string) => {
    onClearPreset();
    setCollectionFilter(val);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (effectiveStatus !== 'all' && p.status !== effectiveStatus) return false;
      if (effectiveCategory !== 'all') {
        if (effectiveCategory === 'none' && p.categoryId !== null) return false;
        if (effectiveCategory !== 'none' && p.categoryId !== effectiveCategory) return false;
      }
      if (effectiveCollection !== 'all' && !p.collectionIds.includes(effectiveCollection)) {
        return false;
      }
      if (q) {
        const catName = p.categoryId ? categoryMap.get(p.categoryId)?.toLowerCase() ?? '' : '';
        const match =
          p.title.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          catName.includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.title.localeCompare(b.title);
        case 'price-asc':
          return a.price - b.price;
        case 'price-desc':
          return b.price - a.price;
        case 'stock-asc':
          return a.stock - b.stock;
        case 'updated':
        default:
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
    });

    return list;
  }, [
    products,
    search,
    effectiveStatus,
    effectiveCategory,
    effectiveCollection,
    sortBy,
    categoryMap,
  ]);

  const counts = useMemo(
    () => ({
      all: products.length,
      active: products.filter((p) => p.status === 'active').length,
      draft: products.filter((p) => p.status === 'draft').length,
      archived: products.filter((p) => p.status === 'archived').length,
    }),
    [products]
  );

  const visibleIds = filtered.map((p) => p.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const activeSelectedIds = Array.from(selectedIds).filter((id) =>
    products.some((p) => p.id === id)
  );

  const clearSelection = () => setSelectedIds(new Set());

  const handleExportCsv = () => {
    const csv = exportProductsToCsv(filtered, categories, collections);
    triggerFileDownload('ll-store-products.csv', csv, 'text/csv');
  };

  const statusTabs: { value: 'all' | ProductStatus; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'active', label: 'Active', count: counts.active },
    { value: 'draft', label: 'Draft', count: counts.draft },
    { value: 'archived', label: 'Archived', count: counts.archived },
  ];

  const hasActiveFilters =
    search.trim() !== '' ||
    effectiveStatus !== 'all' ||
    effectiveCategory !== 'all' ||
    effectiveCollection !== 'all';

  return (
    <div className="space-y-6">
      {/* Title Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Products</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage product listings, photography, pricing, variants, and stock counts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download size={14} />
            Export
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload size={14} />
            Import
          </button>
          <button
            type="button"
            onClick={onAddProduct}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus size={15} />
            Add Product
          </button>
        </div>
      </div>

      {/* Toolbar: Segmented Status + Search + Filters + View Mode */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Interactive status filter segmented control */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start overflow-x-auto max-w-full no-scrollbar">
            {statusTabs.map((tab) => {
              const active = effectiveStatus === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setStatus(tab.value)}
                  className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-orange-700'
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2">
            {/* Search */}
            <div className="relative col-span-2 sm:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, SKU, or tag..."
                className="w-full min-h-[42px] sm:min-h-0 pl-9 pr-3 py-1.5 text-base sm:text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:bg-white transition-colors"
              />
            </div>

            {/* Category filter */}
            <select
              value={effectiveCategory}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by category"
              className="min-h-[42px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md text-slate-700 cursor-pointer"
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="none">Uncategorized</option>
            </select>

            {/* Collection filter */}
            <select
              value={effectiveCollection}
              onChange={(e) => setCollection(e.target.value)}
              aria-label="Filter by collection"
              className="min-h-[42px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md text-slate-700 cursor-pointer"
            >
              <option value="all">All collections</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Sort */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort products"
              className="min-h-[42px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md text-slate-700 cursor-pointer"
            >
              <option value="updated">Recently updated</option>
              <option value="title">Title (A–Z)</option>
              <option value="price-asc">Price (low–high)</option>
              <option value="price-desc">Price (high–low)</option>
              <option value="stock-asc">Stock (low–high)</option>
            </select>

            {/* View mode switcher */}
            <div className="inline-flex items-center justify-self-end p-0.5 bg-slate-100 rounded-md border border-slate-200/80 h-[42px] sm:h-auto">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                aria-pressed={viewMode === 'table'}
                className={`min-w-[40px] sm:min-w-0 h-full sm:h-auto p-1.5 flex items-center justify-center rounded transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-orange-700'
                }`}
              >
                <List size={16} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                className={`min-w-[40px] sm:min-w-0 h-full sm:h-auto p-1.5 flex items-center justify-center rounded transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-orange-700'
                }`}
              >
                <LayoutGrid size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Bulk Action Bar */}
        {activeSelectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
            <div className="flex items-center gap-3 text-xs">
              <span className="font-medium text-slate-900 tabular-nums">
                {activeSelectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={clearSelection}
                className="text-slate-500 hover:text-orange-700 underline underline-offset-4 cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onBulkStatus(activeSelectedIds, 'active');
                  clearSelection();
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Set Active
              </button>
              <button
                type="button"
                onClick={() => {
                  onBulkStatus(activeSelectedIds, 'draft');
                  clearSelection();
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Set Draft
              </button>
              <button
                type="button"
                onClick={() => {
                  onBulkStatus(activeSelectedIds, 'archived');
                  clearSelection();
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Archive
              </button>
              <select
                defaultValue=""
                aria-label="Move selected to category"
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  onBulkCategory(activeSelectedIds, val === 'none' ? null : val);
                  clearSelection();
                  e.target.value = '';
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md cursor-pointer"
              >
                <option value="" disabled>
                  Move to category...
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="none">Uncategorized</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  onBulkDelete(activeSelectedIds);
                  clearSelection();
                }}
                className="px-3 py-1.5 text-xs font-medium text-[#E40014] bg-white border border-red-200 rounded-md hover:bg-red-50 cursor-pointer whitespace-nowrap"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Results Area */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={18} />}
          title={hasActiveFilters ? 'No matching products' : 'Your catalog is empty'}
          description={
            hasActiveFilters
              ? 'Try adjusting your search query, status tab, or category filter.'
              : 'Upload your first product with studio imagery, pricing, variants, and detailed specifications.'
          }
          actionLabel={hasActiveFilters ? 'Clear Filters' : 'Add Product'}
          onAction={() => {
            if (hasActiveFilters) {
              setSearch('');
              setStatus('all');
              setCategory('all');
              setCollection('all');
            } else {
              onAddProduct();
            }
          }}
        />
      ) : viewMode === 'table' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {/* Mobile Touch Card List */}
          <div className="md:hidden divide-y divide-slate-200/80">
            {filtered.map((product) => {
              const primary = getPrimaryImage(product);
              const catName = product.categoryId
                ? categoryMap.get(product.categoryId) ?? 'Uncategorized'
                : 'Uncategorized';
              const checked = selectedIds.has(product.id);
              return (
                <div
                  key={product.id}
                  className={`p-3.5 transition-colors ${checked ? 'bg-slate-50' : ''}`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(product.id)}
                      aria-label={`Select ${product.title}`}
                      className="mt-1 w-4 h-4 rounded border-slate-300 accent-slate-900 cursor-pointer shrink-0"
                    />
                    <div
                      onClick={() => onEditProduct(product.id)}
                      className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer"
                    >
                      <MediaThumbnail
                        src={primary?.url}
                        alt={primary?.alt ?? product.title}
                        className="w-14 h-14"
                        iconSize={18}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 line-clamp-2 leading-snug">
                          {product.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {catName} · <span className="font-mono">{product.sku}</span>
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                            {formatMoney(product.price, settings.currencySymbol)}
                          </span>
                          <div className="flex items-center gap-1.5 text-xs">
                            <ProductStatusText status={product.status} />
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono text-slate-600 tabular-nums">
                              {product.stock} qty
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 pl-7 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEditProduct(product.id)}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md active:bg-slate-100 cursor-pointer"
                    >
                      <Pencil size={13} />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateProduct(product.id)}
                      aria-label={`Duplicate ${product.title}`}
                      className="min-h-[38px] min-w-[40px] inline-flex items-center justify-center text-slate-600 bg-white border border-slate-200 rounded-md active:bg-slate-100 cursor-pointer"
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProduct(product.id)}
                      aria-label={`Delete ${product.title}`}
                      className="min-h-[38px] min-w-[40px] inline-flex items-center justify-center text-[#E40014] bg-white border border-red-200 rounded-md active:bg-red-50 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop / Tablet High-Density Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleAllVisible}
                      aria-label="Select all visible products"
                      className="rounded border-slate-300 accent-slate-900 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3">Product</th>
                  <th className="py-3 px-3 hidden md:table-cell">Category</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Price</th>
                  <th className="py-3 px-3 text-right">Stock</th>
                  <th className="py-3 px-3 hidden xl:table-cell text-right">Updated</th>
                  <th className="py-3 pl-3 pr-4 text-right w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {filtered.map((product) => {
                  const primary = getPrimaryImage(product);
                  const catName = product.categoryId
                    ? categoryMap.get(product.categoryId) ?? 'Uncategorized'
                    : 'Uncategorized';
                  const checked = selectedIds.has(product.id);
                  return (
                    <tr
                      key={product.id}
                      className={`group transition-colors ${
                        checked ? 'bg-slate-50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOne(product.id)}
                          aria-label={`Select ${product.title}`}
                          className="rounded border-slate-300 accent-slate-900 cursor-pointer"
                        />
                      </td>
                      <td
                        className="py-3 px-3 cursor-pointer"
                        onClick={() => onEditProduct(product.id)}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <MediaThumbnail
                            src={primary?.url}
                            alt={primary?.alt ?? product.title}
                            className="w-11 h-11"
                            iconSize={15}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate max-w-[260px]">
                              {product.title}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              <span className="font-mono">{product.sku}</span>
                              {product.brand && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span>{product.brand}</span>
                                </>
                              )}
                              {product.variants.length > 0 && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="tabular-nums">
                                    {product.variants.length} variants
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-sm text-slate-600 hidden md:table-cell whitespace-nowrap">
                        {catName}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col gap-0.5">
                          <ProductStatusText status={product.status} />
                          <StockStatusText
                            stock={product.stock}
                            threshold={product.lowStockThreshold}
                            archived={product.status === 'archived'}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <p className="font-mono text-sm text-slate-900 tabular-nums">
                          {formatMoney(product.price, settings.currencySymbol)}
                        </p>
                        {product.compareAtPrice && product.compareAtPrice > product.price && (
                          <p className="font-mono text-[11px] text-slate-400 line-through tabular-nums">
                            {formatMoney(product.compareAtPrice, settings.currencySymbol)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm text-slate-800 tabular-nums whitespace-nowrap">
                        {product.stock}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-slate-500 tabular-nums hidden xl:table-cell whitespace-nowrap">
                        {formatRelativeDate(product.updatedAt)}
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditProduct(product.id)}
                            title="Edit product"
                            aria-label={`Edit ${product.title}`}
                            className="p-1.5 text-slate-500 hover:text-orange-700 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateProduct(product.id)}
                            title="Duplicate product"
                            aria-label={`Duplicate ${product.title}`}
                            className="p-1.5 text-slate-500 hover:text-orange-700 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                          >
                            <Copy size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProduct(product.id)}
                            title="Delete product"
                            aria-label={`Delete ${product.title}`}
                            className="p-1.5 text-slate-500 hover:text-[#E40014] hover:bg-red-50 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/50 text-xs text-slate-500 flex items-center justify-between">
            <span className="tabular-nums">
              Showing {filtered.length} of {products.length} products
            </span>
          </div>
        </div>
      ) : (
        /* Visual Studio Grid View */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((product) => {
            const primary = getPrimaryImage(product);
            const catName = product.categoryId
              ? categoryMap.get(product.categoryId) ?? 'Uncategorized'
              : 'Uncategorized';
            const checked = selectedIds.has(product.id);
            return (
              <article
                key={product.id}
                className={`group bg-white border rounded-lg overflow-hidden transition-colors ${
                  checked ? 'border-slate-900' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div
                  className="relative aspect-[4/3] bg-slate-100 cursor-pointer overflow-hidden"
                  onClick={() => onEditProduct(product.id)}
                >
                  <MediaThumbnail
                    src={primary?.url}
                    alt={primary?.alt ?? product.title}
                    className="w-full h-full rounded-none border-0"
                    iconSize={24}
                    fallbackLabel="No photo uploaded"
                  />
                  <label
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-3 left-3 w-7 h-7 bg-white/95 border border-slate-200 rounded flex items-center justify-center cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(product.id)}
                      aria-label={`Select ${product.title}`}
                      className="rounded border-slate-300 accent-slate-900 cursor-pointer"
                    />
                  </label>
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 truncate">
                        {catName}
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono">{product.sku}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => onEditProduct(product.id)}
                        className="mt-1 text-left text-sm font-semibold text-slate-900 hover:underline underline-offset-4 truncate block max-w-full cursor-pointer"
                      >
                        {product.title}
                      </button>
                    </div>
                    <p className="font-mono text-sm font-medium text-slate-900 tabular-nums shrink-0">
                      {formatMoney(product.price, settings.currencySymbol)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <div className="flex items-center gap-2 text-xs">
                      <ProductStatusText status={product.status} />
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {product.stock} in stock
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditProduct(product.id)}
                        aria-label={`Edit ${product.title}`}
                        className="p-1.5 text-slate-500 hover:text-orange-700 hover:bg-slate-100 rounded cursor-pointer"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(product.id)}
                        aria-label={`Delete ${product.title}`}
                        className="p-1.5 text-slate-500 hover:text-[#E40014] hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
