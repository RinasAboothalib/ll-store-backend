'use client';

import React, { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Button,
  SelectInput,
  StatusIndicator,
  SurfaceCard,
  TextInput,
} from '@/components/ui/Primitives';
import {
  exportProductsToCsv,
  formatMoney,
  triggerFileDownload,
} from '@/lib/catalogRepository';
import type { Category, Product, ProductStatus } from '@/types/catalog';

interface ProductsViewProps {
  products: Product[];
  categories: Category[];
  currencySymbol: string;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProducts: (ids: string[]) => void;
  onBulkStatus: (ids: string[], status: ProductStatus) => void;
  onOpenImport: () => void;
}

export function ProductsView({
  products,
  categories,
  currencySymbol,
  onAddProduct,
  onEditProduct,
  onDeleteProducts,
  onBulkStatus,
  onOpenImport,
}: ProductsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const categoryById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (stockFilter === 'out' && p.stock > 0) return false;
      if (stockFilter === 'low' && (p.stock <= 0 || p.stock > p.lowStockThreshold)) return false;

      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [products, search, statusFilter, categoryFilter, stockFilter]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((p) => selectedIds.includes(p.id));

  function toggleSelectAll() {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((p) => p.id));
    }
  }

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleExportCsv() {
    const csv = exportProductsToCsv(filtered, categoryById);
    triggerFileDownload(
      `ll-shop-products-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold text-slate-900">
            Products
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            Showing {filtered.length} of {products.length} catalog items.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExportCsv}>
            <Download className="w-4 h-4" />
            Export CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={onOpenImport}>
            <FileSpreadsheet className="w-4 h-4" />
            Bulk Import
          </Button>
          <Button onClick={onAddProduct}>
            <Plus className="w-4 h-4" />
            Add Product
          </Button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <SurfaceCard className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, SKU, brand, or tag..."
              className="pl-9"
            />
          </div>
          <div className="md:col-span-2">
            <SelectInput
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ProductStatus)}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </SelectInput>
          </div>
          <div className="md:col-span-3">
            <SelectInput
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectInput>
          </div>
          <div className="md:col-span-2">
            <SelectInput
              aria-label="Filter by stock"
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as 'all' | 'low' | 'out')}
            >
              <option value="all">All Stock</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
            </SelectInput>
          </div>
        </div>

        {selectedIds.length > 0 ? (
          <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 tabular-nums">
              {selectedIds.length} selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onBulkStatus(selectedIds, 'active');
                  setSelectedIds([]);
                }}
              >
                Set Active
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onBulkStatus(selectedIds, 'draft');
                  setSelectedIds([]);
                }}
              >
                Set Draft
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  onDeleteProducts(selectedIds);
                  setSelectedIds([]);
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected
              </Button>
            </div>
          </div>
        ) : null}
      </SurfaceCard>

      {/* Desktop Data Grid */}
      <SurfaceCard className="hidden md:block overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">No products match your current filters.</p>
            <Button onClick={onAddProduct}>
              <Plus className="w-4 h-4" />
              Add Product
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all visible products"
                    />
                  </th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((product) => {
                  const isLow =
                    product.trackInventory &&
                    product.stock > 0 &&
                    product.stock <= product.lowStockThreshold;
                  const isOut = product.trackInventory && product.stock <= 0;

                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(product.id)}
                          onChange={() => toggleOne(product.id)}
                          aria-label={`Select ${product.title}`}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onEditProduct(product)}
                          className="flex items-center gap-3 text-left cursor-pointer group"
                        >
                          <img
                            src={product.images[0]?.url || '/images/ll_shop_logo.jpg'}
                            alt={product.title}
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 group-hover:text-orange-700 truncate max-w-[260px]">
                              {product.title}
                            </p>
                            <p className="text-xs font-mono text-slate-500">
                              {product.sku || 'NO-SKU'}
                              {product.variants.length > 0 ? ` • ${product.variants.length} vars` : ''}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {categoryById[product.categoryId] || 'Uncategorized'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusIndicator tone={product.status} label={product.status} />
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-medium ${
                          isOut ? 'text-[#E40014]' : isLow ? 'text-amber-700' : 'text-slate-700'
                        }`}
                      >
                        {product.stock}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatMoney(product.price, currencySymbol)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onEditProduct(product)}
                            aria-label={`Edit ${product.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onDeleteProducts([product.id])}
                            aria-label={`Delete ${product.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5 text-[#E40014]" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {/* Mobile Card List */}
      <div className="md:hidden space-y-3">
        {filtered.map((product) => (
          <SurfaceCard key={product.id} className="p-3.5">
            <div className="flex items-start gap-3">
              <img
                src={product.images[0]?.url || '/images/ll_shop_logo.jpg'}
                alt={product.title}
                className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900 leading-snug">{product.title}</p>
                  <StatusIndicator tone={product.status} label={product.status} />
                </div>
                <p className="text-xs font-mono text-slate-500 mt-0.5">{product.sku}</p>
                <div className="flex items-center justify-between mt-2.5">
                  <span className="font-mono font-bold text-sm text-slate-900 tabular-nums">
                    {formatMoney(product.price, currencySymbol)}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">Stock: {product.stock}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 mt-3 pt-2.5 border-t border-slate-100">
              <Button variant="secondary" size="sm" onClick={() => onEditProduct(product)}>
                <Pencil className="w-3.5 h-3.5" />
                Edit Product
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDeleteProducts([product.id])}
                aria-label={`Delete ${product.title}`}
              >
                <Trash2 className="w-4 h-4 text-[#E40014]" />
              </Button>
            </div>
          </SurfaceCard>
        ))}
      </div>
    </div>
  );
}
