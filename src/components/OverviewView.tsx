'use client';

import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  FolderTree,
  Layers,
  Package,
  Plus,
  TrendingUp,
} from 'lucide-react';
import { Button, StatusIndicator, SurfaceCard } from '@/components/ui/Primitives';
import { formatMoney, formatRelativeDate } from '@/lib/catalogRepository';
import type { AdminTab, CatalogState, Product } from '@/types/catalog';

interface OverviewViewProps {
  catalog: CatalogState;
  onNavigate: (tab: AdminTab) => void;
  onEditProduct: (product: Product) => void;
  onCreateProduct: () => void;
}

export function OverviewView({
  catalog,
  onNavigate,
  onEditProduct,
  onCreateProduct,
}: OverviewViewProps) {
  const { products, categories, collections, store } = catalog;
  const activeProducts = products.filter((p) => p.status === 'active');
  const draftProducts = products.filter((p) => p.status === 'draft');
  const lowStockProducts = products.filter(
    (p) => p.trackInventory && p.stock > 0 && p.stock <= p.lowStockThreshold
  );
  const outOfStockProducts = products.filter((p) => p.trackInventory && p.stock <= 0);

  const inventoryValue = products.reduce(
    (sum, p) => sum + Number(p.price || 0) * Math.max(0, Number(p.stock || 0)),
    0
  );
  const totalUnits = products.reduce((sum, p) => sum + Math.max(0, Number(p.stock || 0)), 0);

  const categoryById = Object.fromEntries(categories.map((c) => [c.id, c.name]));

  const recentProducts = [...products]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, 6);

  const kpis = [
    {
      label: 'Active Products',
      value: String(activeProducts.length),
      sub: `${products.length} total SKUs • ${draftProducts.length} drafts`,
      icon: Package,
    },
    {
      label: 'Total Stock Units',
      value: totalUnits.toLocaleString('en-LK'),
      sub: `${outOfStockProducts.length} out of stock • ${lowStockProducts.length} low`,
      icon: Boxes,
    },
    {
      label: 'Retail Stock Value',
      value: formatMoney(inventoryValue, store.currencySymbol),
      sub: 'Across all active & draft items',
      icon: TrendingUp,
    },
    {
      label: 'Categories & Collections',
      value: `${categories.length} / ${collections.length}`,
      sub: `${collections.filter((c) => c.isVisible).length} visible storefront collections`,
      icon: Layers,
    },
  ];

  const attentionList = [
    ...outOfStockProducts.map((p) => ({ product: p, kind: 'out' as const })),
    ...lowStockProducts.map((p) => ({ product: p, kind: 'low' as const })),
    ...draftProducts.map((p) => ({ product: p, kind: 'draft' as const })),
  ].slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold text-slate-900 text-balance">
            Store Overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live catalog metrics for {store.storeName} ({store.currency}).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => onNavigate('products')}>
            Manage Catalog
          </Button>
          <Button onClick={onCreateProduct}>
            <Plus className="w-4 h-4" />
            Add Product
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <SurfaceCard key={item.label} className="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {item.label}
                </span>
                <Icon className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
              <p className="mt-2.5 font-[family-name:var(--font-display)] text-2xl font-bold text-slate-900 tabular-nums">
                {item.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{item.sub}</p>
            </SurfaceCard>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recently Updated Products */}
        <SurfaceCard className="lg:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
                Recent Catalog Activity
              </h2>
              <p className="text-xs text-slate-500">Last synced {formatRelativeDate(catalog.lastSyncedAt)}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('products')}>
              View All
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          <div className="divide-y divide-slate-100">
            {recentProducts.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm text-slate-600 mb-3">No products in your catalog yet.</p>
                <Button onClick={onCreateProduct}>
                  <Plus className="w-4 h-4" />
                  Create First Product
                </Button>
              </div>
            ) : (
              recentProducts.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onEditProduct(product)}
                  className="w-full px-5 py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={product.images[0]?.url || '/images/ll_shop_logo.jpg'}
                      alt={product.title}
                      className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{product.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        <span className="font-mono">{product.sku || 'NO-SKU'}</span>
                        {' • '}
                        {categoryById[product.categoryId] || 'Uncategorized'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="text-sm font-semibold text-slate-900 tabular-nums">
                        {formatMoney(product.price, store.currencySymbol)}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">{product.stock} in stock</p>
                    </div>
                    <StatusIndicator tone={product.status} label={product.status} />
                  </div>
                </button>
              ))
            )}
          </div>
        </SurfaceCard>

        {/* Attention & Category Breakdown */}
        <div className="space-y-5">
          <SurfaceCard className="overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
                  Inventory Alerts
                </h2>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                {attentionList.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {attentionList.length === 0 ? (
                <p className="px-5 py-6 text-xs text-slate-500">
                  All products are active and adequately stocked.
                </p>
              ) : (
                attentionList.map(({ product, kind }) => (
                  <button
                    key={`${kind}-${product.id}`}
                    type="button"
                    onClick={() => onEditProduct(product)}
                    className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{product.title}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {kind === 'out'
                          ? 'Out of stock (0 units)'
                          : kind === 'low'
                            ? `Low stock (${product.stock} left)`
                            : 'Draft — hidden from storefront'}
                      </p>
                    </div>
                    <StatusIndicator
                      tone={kind === 'out' ? 'danger' : 'warning'}
                      label={kind === 'out' ? 'Empty' : kind === 'low' ? 'Low' : 'Draft'}
                    />
                  </button>
                ))
              )}
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <FolderTree className="w-4 h-4 text-slate-500" />
                <h2 className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900">
                  Category Mix
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('categories')}
                className="text-xs font-medium text-orange-700 hover:underline cursor-pointer"
              >
                Edit
              </button>
            </div>
            <div className="space-y-2.5">
              {categories.map((cat) => {
                const count = products.filter((p) => p.categoryId === cat.id).length;
                const pct = products.length > 0 ? Math.round((count / products.length) * 100) : 0;
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 truncate">{cat.name}</span>
                      <span className="font-mono text-slate-500 tabular-nums">{count}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-slate-900 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </SurfaceCard>
        </div>
      </div>
    </div>
  );
}
